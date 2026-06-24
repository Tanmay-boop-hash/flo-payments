const VALID_TRANSITIONS = {
    INITIATED: ['PENDING', 'FAILED'],
    PENDING: ['PROCESSING', 'FAILED'],
    PROCESSING: ['SUCCESS', 'FAILED'],
    SUCCESS: ['REVERSED'],
    FAILED: [],
    REVERSED: [],
};

const transition = (current, next) => {
    const allowed = VALID_TRANSITIONS[current];
    if ( !allowed ) throw new Error(`Unknown state: ${current}`);
    if ( !allowed.includes(next) ){
        throw new Error(`Invalid transition: ${current} → ${next}`);
    }
    return next;
};

module.exports = { transition, VALID_TRANSITIONS };