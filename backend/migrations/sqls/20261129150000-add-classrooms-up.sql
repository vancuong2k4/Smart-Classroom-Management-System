-- T025: Quản lý Phòng học & Hạ tầng Mạng (Classrooms & Wi-Fi IP)

CREATE TABLE IF NOT EXISTS classrooms (
    id SERIAL PRIMARY KEY,
    code VARCHAR(50) UNIQUE NOT NULL,
    name VARCHAR(255) NOT NULL,
    building VARCHAR(100),
    floor INTEGER,
    capacity INTEGER NOT NULL DEFAULT 60 CONSTRAINT chk_classrooms_capacity CHECK (capacity > 0),
    location GEOMETRY(Point, 4326),
    default_radius_meters INTEGER NOT NULL DEFAULT 50 CONSTRAINT chk_classrooms_radius CHECK (default_radius_meters BETWEEN 10 AND 1000),
    wifi_name VARCHAR(100),
    ip_range CIDR NOT NULL DEFAULT '0.0.0.0/0',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_classrooms_building ON classrooms(building);
CREATE INDEX IF NOT EXISTS idx_classrooms_active ON classrooms(is_active);

-- Gán phòng học mặc định cho khóa học
ALTER TABLE courses
    ADD COLUMN IF NOT EXISTS default_classroom_id INTEGER REFERENCES classrooms(id) ON DELETE SET NULL;

-- Lưu phòng học thực tế của từng phiên điểm danh
ALTER TABLE sessions
    ADD COLUMN IF NOT EXISTS classroom_id INTEGER REFERENCES classrooms(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_sessions_classroom ON sessions(classroom_id);
