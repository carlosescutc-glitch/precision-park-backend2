CREATE DATABASE IF NOT EXISTS precision_park
  CHARACTER SET utf8mb4 
  COLLATE utf8mb4_unicode_ci;

USE precision_park;

CREATE TABLE IF NOT EXISTS pagos (
  id INT AUTO_INCREMENT PRIMARY KEY,
  usuario VARCHAR(100) NOT NULL,
  ticket VARCHAR(50) NOT NULL,
  payment_id VARCHAR(100) NOT NULL,
  preference_id VARCHAR(100) NOT NULL,
  status VARCHAR(50) NOT NULL,
  status_detail VARCHAR(100) NOT NULL,
  amount DECIMAL(10,2) NOT NULL,
  currency VARCHAR(10) NOT NULL,
  payment_method VARCHAR(50) NOT NULL,
  card_last_four_digits VARCHAR(4) NOT NULL,
  vehicle VARCHAR(100),
  placas VARCHAR(20) NOT NULL,
  cajon VARCHAR(10) NOT NULL,
  fecha VARCHAR(20) NOT NULL,
  hora VARCHAR(20) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
