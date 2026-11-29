-- T026: Trung Tâm Giám Sát & Nhật Ký Bảo Mật (Fraud Detection & Security Audit)

CREATE TABLE IF NOT EXISTS security_logs (
    id SERIAL PRIMARY KEY,
    event_type VARCHAR(50) NOT NULL,
    severity VARCHAR(20) NOT NULL DEFAULT 'MEDIUM'
        CONSTRAINT chk_security_logs_severity CHECK (severity IN ('HIGH', 'MEDIUM', 'LOW', 'INFO')),
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    course_id INTEGER REFERENCES courses(id) ON DELETE SET NULL,
    session_id INTEGER REFERENCES sessions(id) ON DELETE SET NULL,
    ip_address INET,
    device_id VARCHAR(255),
    registered_device_id VARCHAR(255),
    distance_meters NUMERIC(10, 2),
    allowed_radius_meters INTEGER,
    location GEOMETRY(Point, 4326),
    details TEXT NOT NULL,
    metadata JSONB,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_security_logs_created_at ON security_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_security_logs_event_type ON security_logs(event_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_security_logs_course_id ON security_logs(course_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_security_logs_user_id ON security_logs(user_id, created_at DESC);

-- Đồng bộ lịch sử các lần vi phạm INVALID_LOCATION đã ghi nhận trước đây vào security_logs
INSERT INTO security_logs (
    event_type, severity, user_id, course_id, session_id,
    ip_address, distance_meters, allowed_radius_meters, location, details, created_at
)
SELECT
    CASE
        WHEN NOT (
            s.ip_range = '0.0.0.0/0'::cidr
            OR s.ip_range = '::/0'::cidr
            OR (a.scanned_ip IS NOT NULL AND family(a.scanned_ip) = family(s.ip_range) AND a.scanned_ip <<= s.ip_range)
        ) THEN 'INVALID_IP'
        ELSE 'OUT_OF_GPS_RANGE'
    END AS event_type,
    'HIGH' AS severity,
    a.student_id,
    s.course_id,
    a.session_id,
    a.scanned_ip,
    CASE
        WHEN a.scanned_location IS NOT NULL AND s.location IS NOT NULL
        THEN ROUND(ST_DistanceSphere(s.location, a.scanned_location)::numeric, 2)
        ELSE NULL
    END AS distance_meters,
    s.radius_meters,
    a.scanned_location,
    CASE
        WHEN NOT (
            s.ip_range = '0.0.0.0/0'::cidr
            OR s.ip_range = '::/0'::cidr
            OR (a.scanned_ip IS NOT NULL AND family(a.scanned_ip) = family(s.ip_range) AND a.scanned_ip <<= s.ip_range)
        ) THEN 'Đồng bộ lịch sử: IP không thuộc mạng Wi-Fi phòng học (' || COALESCE(a.scanned_ip::text, 'N/A') || ')'
        ELSE 'Đồng bộ lịch sử: Vị trí GPS vượt bán kính cho phép (' || COALESCE(ROUND(ST_DistanceSphere(s.location, a.scanned_location))::text, '?') || 'm / ' || s.radius_meters || 'm)'
    END AS details,
    a.created_at
FROM attendance_records a
JOIN sessions s ON s.id = a.session_id
WHERE a.status = 'INVALID_LOCATION';
