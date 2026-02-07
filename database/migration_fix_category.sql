-- Migration script to change category column from ENUM to VARCHAR
-- This allows new categories added via superadmin to be used

-- Run this SQL script to update existing database
ALTER TABLE chats MODIFY COLUMN category VARCHAR(100) DEFAULT 'others';
