CREATE TABLE users (
  id            SERIAL PRIMARY KEY,
  username      VARCHAR(50) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role          VARCHAR(20) NOT NULL DEFAULT 'staff' CHECK (role IN ('admin', 'staff')),
  created_at    TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE customers (
  id          SERIAL PRIMARY KEY,
  full_name   VARCHAR(100) NOT NULL,
  national_id CHAR(10) UNIQUE NOT NULL CHECK (national_id ~ '^[0-9]{10}$'),
  mobile      VARCHAR(10) NOT NULL CHECK (mobile ~ '^05[0-9]{8}$'),
  region      VARCHAR(50) NOT NULL,
  city        VARCHAR(50) NOT NULL,
  district    VARCHAR(50) NOT NULL,
  street      VARCHAR(100) NOT NULL,
  created_at  TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE audit_log (
  id                   SERIAL PRIMARY KEY,
  user_id              INTEGER REFERENCES users(id),
  action               VARCHAR(30) NOT NULL,
  national_id_searched CHAR(10),
  found                BOOLEAN,
  created_at           TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_customers_region ON customers(region);
CREATE INDEX idx_audit_created ON audit_log(created_at);
