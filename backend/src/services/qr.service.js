const crypto = require('crypto');
const { redisClient } = require('../config/redis');
const sessionConfig = require('../config/session');

const TTL_MS = sessionConfig.qrRotateIntervalMs;

const CREATE_QR_SCRIPT = `
    local current = redis.call('GET', KEYS[1])
    local ttl = redis.call('PTTL', KEYS[1])

    if current and ttl > 0 then
        return {current, ttl}
    end

    redis.call('PSETEX', KEYS[1], ARGV[2], ARGV[1])
    redis.call('PSETEX', KEYS[2], ARGV[2], ARGV[3])

    return {ARGV[1], tonumber(ARGV[2])}
`;

const VERIFY_QR_SCRIPT = `
    local sessionId = redis.call('GET', KEYS[1])
    if not sessionId then return false end

    local current = redis.call(
        'GET', 'qr:b22:session:' .. sessionId
    )

    if current ~= ARGV[1] then return false end
    return sessionId
`;

const generateToken = async (sessionId) => {
    const id = String(sessionId);
    const candidate = crypto.randomBytes(16).toString('hex');

    const result = await redisClient.eval(CREATE_QR_SCRIPT, {
        keys: [
            `qr:b22:session:${id}`,
            `qr:b22:token:${candidate}`
        ],
        arguments: [
            candidate,
            String(TTL_MS),
            id
        ]
    });

    return {
        token: result[0],
        expiresInMs: Number(result[1])
    };
};

const verifyToken = async (token) => {
    if (typeof token !== 'string' ||
        !/^[a-f0-9]{32}$/.test(token)) {
        return null;
    }

    const sessionId = await redisClient.eval(VERIFY_QR_SCRIPT, {
        keys: [`qr:b22:token:${token}`],
        arguments: [token]
    });

    return sessionId ? Number(sessionId) : null;
};

module.exports = { generateToken, verifyToken };
