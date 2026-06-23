const router = require('express').Router();
const pool = require('../db');
const authenticate = require('../middleware/auth');

// Get your own wallet balance
router.get('/me', authenticate, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT w.id, w.balance, w.currency, w.status
       FROM wallets w WHERE w.user_id = $1`,
      [req.userId]
    );
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Could not fetch wallet' });
  }
});

module.exports = router;