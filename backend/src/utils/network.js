/**
 * Tiện ích xử lý địa chỉ mạng (IP / CIDR).
 */
const net = require('net');

/**
 * Kiểm tra & chuẩn hóa một dải IP dạng CIDR.
 *   "192.168.1.0/24" -> "192.168.1.0/24"
 *   "10.0.0.5"       -> "10.0.0.5/32"   (1 IP duy nhất)
 *   "2001:db8::/32"  -> "2001:db8::/32"
 * Phần "host bits" (vd: 192.168.1.5/24) sẽ được PostgreSQL chuẩn hóa về địa chỉ mạng
 * bằng hàm network() khi lưu.
 * @returns {string|null} CIDR hợp lệ, hoặc null nếu sai định dạng
 */
const normalizeCidr = (value) => {
    if (typeof value !== 'string') return null;

    const [address, prefix, ...rest] = value.trim().split('/');
    if (rest.length > 0) return null;

    const version = net.isIP(address); // 4, 6 hoặc 0 (không hợp lệ)
    if (version === 0) return null;

    const maxPrefix = version === 4 ? 32 : 128;
    if (prefix === undefined) return `${address}/${maxPrefix}`;

    if (!/^\d{1,3}$/.test(prefix) || Number(prefix) > maxPrefix) return null;
    return `${address}/${Number(prefix)}`;
};

/**
 * Trích xuất địa chỉ IP thực của client từ HTTP Request.
 * Chuẩn hóa IPv4-mapped IPv6 (::ffff:192.168.1.1 -> 192.168.1.1) và ::1 -> 127.0.0.1.
 * @param {import('express').Request} req
 * @returns {string|null}
 */
const extractClientIp = (req) => {
    if (!req) return null;

    let rawIp = null;
    const forwarded = req.headers?.['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.trim()) {
        rawIp = forwarded.split(',')[0].trim();
    } else {
        rawIp = req.ip || req.connection?.remoteAddress || req.socket?.remoteAddress || null;
    }

    if (!rawIp || typeof rawIp !== 'string') return null;

    let cleanIp = rawIp.trim();
    if (cleanIp.startsWith('::ffff:')) {
        cleanIp = cleanIp.substring(7);
    }
    if (cleanIp === '::1') {
        cleanIp = '127.0.0.1';
    }

    return net.isIP(cleanIp) ? cleanIp : null;
};

/**
 * Gợi ý subnet /24 từ một địa chỉ IPv4 (vd: 192.168.10.25 -> 192.168.10.0/24).
 */
const suggestSubnet24 = (ip) => {
    if (!ip || !net.isIPv4(ip)) return null;
    const parts = ip.split('.');
    return `${parts[0]}.${parts[1]}.${parts[2]}.0/24`;
};

module.exports = { normalizeCidr, extractClientIp, suggestSubnet24 };
