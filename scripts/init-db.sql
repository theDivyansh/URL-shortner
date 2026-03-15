-- Database initialization script for URL Shortener

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Create indexes for better performance
-- Note: Most indexes are created by Sequelize, but we can add some optimizations here

-- Partial index for active URLs only
-- CREATE INDEX IF NOT EXISTS idx_urls_active_short_code ON urls (short_code) WHERE is_active = true;

-- Index for time-based analytics queries
-- CREATE INDEX IF NOT EXISTS idx_clicks_url_time ON clicks (url_id, created_at DESC);

-- Grant permissions
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO postgres;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO postgres;
