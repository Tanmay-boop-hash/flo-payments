const pool = require('../db');
const { transition } = require('../utils/stateMachine');

// Helper — update transaction state with validation
const updateTxStatus = async (client, txId, currentStatus, nextStatus, failureReason = null) => {
  transition(currentStatus, nextStatus); // throws if invalid
  await client.query(
    `UPDATE transactions 
     SET status = $1, failure_reason = $2, updated_at = NOW()
     WHERE id = $3`,
    [nextStatus, failureReason, txId]
  );
};

const transfer = async (req, res) => {
    const senderId = req.userId;
    const { receiver_email, amount, idempotency_key } = req.body;

    // -- Basic Validation --
    if(!amount || amount <= 0) {
        return res.status(400).json({ error: 'Amount must be positive' });
    }
    if(!receiver_email) {
        return res.status(400).json({ error: 'Receiver email required' });
    }

    const client = await pool.connect();  // grab a dedicated client for transaction

    try {
        // -- Find receiver --
        const receiverResult = await client.query(
            `SELECT id FROM users WHERE email = $1`, [receiver_email]
        );
        if(receiverResult.rows.length === 0) {
            return res.status(404).json({ error: 'Receiver not found' });
        }
        const receiverId = receiverResult.rows[0].id;

        if(receiverId === senderId) {
            return res.status(400).json({ error: 'Cannot transfer to yourself' });
        }

        // -- Create transaction record (INITIATED) --
        const txResult = await client.query(
            `INSERT INTO transactions (sender_id, receiver_id, amount,  status, idempotency_key)
            VALUES ($1, $2, $3, 'INITIATED', $4)
            RETURNING id`,
            [senderId, receiverId, amount, idempotency_key || null]
        );
        const transactionId = txResult.rows[0].id;
        let currentStatus = 'INITIATED';

        // -- Begin atomic transfer -- 

        // Move to PENDING
        await client.query('BEGIN');
        await updateTxStatus(client, transactionId, currentStatus, 'PENDING');
        currentStatus = 'PENDING';

        // Lock both wallet rows — order by user ID to prevent deadlocks
        // (if two transfers happen simultaneously between the same two users in opposite directions, always lock the lower ID first)

        const lockOrder = [senderId, receiverId].sort();
        await client.query(
            `SELECT id, balance FROM wallets WHERE user_id = ANY($1::uuid[]) FOR UPDATE`,[lockOrder]
        );

        // Fetch sender balance
        const senderWallet = await client.query(
            `SELECT balance FROM wallets WHERE user_id = $1`, [senderId]
        );
        const senderBalance = parseFloat(senderWallet.rows[0].balance);

        // Check sufficient balance
        if(senderBalance < amount) {
            await updateTxStatus(client, transactionId, currentStatus, 'FAILED', 'Insufficient balance');
            await client.query('COMMIT');
            return res.status(400).json({ error: 'Insufficient balance' });
        }

        // Move to PROCESSING
        await updateTxStatus(client, txId, currentStatus, 'PROCESSING');
        currentStatus = 'PROCESSING';

        // Deduct from sender
        await client.query(
            'UPDATE wallets SET balance = balance - $1 WHERE user_id = $2', [amount, senderId]
        );

        // Add to receiver
        await client.query(
            'UPDATE wallets SET balance = balance + $1 WHERE user_id = $2', [amount, receiverId]
        );

        // Write ledger entries
        await client.query(
            `INSERT INTO ledger_entries (transaction_id, user_id, amount, entry_type)
            VALUES ($1, $2, $3, 'DEBIT'), ($1, $4, $5, 'CREDIT')`,
            [transactionId, senderId, -amount, receiverId, amount]
        );

        // Mark transaction success
        await client.query(
            `UPDATE transactions SET status = 'SUCCESS', updated_at = NOW() WHERE id = $1`, [transactionId]
        );

        // Move to SUCCESS
        await updateTxStatus(client, transactionId, currentStatus, 'SUCCESS');
        await client.query('COMMIT');

        res.status(200).json({
            message: 'Transaction successful',
            transaction_id: transactionId, 
            amount,
            new_balance: senderBalance - amount
        });

    } catch (err) {
        await client.query('ROLLBACK').catch(() => {}); // rollback if possible
        console.error('Transfer error:', err);

        // Try to mark transaction as failed if it was created (best effort — don't throw if this also fails)
        res.status(500).json({ error: 'Transfer failed' });
    } finally {
        client.release(); // always return client to pool
    }
};

const getTransactionHistory = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT 
        t.id,
        t.amount,
        t.status,
        t.created_at,
        t.failure_reason,
        sender.name as sender_name,
        receiver.name as receiver_name,
        CASE 
          WHEN t.sender_id = $1 THEN 'SENT'
          ELSE 'RECEIVED'
        END as direction
       FROM transactions t
       JOIN users sender ON sender.id = t.sender_id
       JOIN users receiver ON receiver.id = t.receiver_id
       WHERE t.sender_id = $1 OR t.receiver_id = $1
       ORDER BY t.created_at DESC`,
      [req.userId]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Could not fetch transactions' });
  }
};

module.exports = { transfer, getTransactionHistory };