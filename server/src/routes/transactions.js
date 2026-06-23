const router = require('express').Router();
const authenticate = require('../middleware/auth');
const { transfer, getTransactionHistory } = require('../controllers/transferController');

router.post('/transfer', authenticate, transfer);
router.get('/history', authenticate, getTransactionHistory);

module.exports = router;