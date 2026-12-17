-- Add the fields and conversation table used by the support helpdesk.
-- The migration runner replays files, so each statement is safe to repeat.
ALTER TABLE support_requests
  ADD COLUMN IF NOT EXISTS assigned_to varchar(100),
  ADD COLUMN IF NOT EXISTS due_date date,
  ADD COLUMN IF NOT EXISTS admin_reply_viewed_at timestamp;

CREATE TABLE IF NOT EXISTS support_request_messages (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  support_request_id bigint NOT NULL REFERENCES support_requests(id),
  sender_user_id uuid REFERENCES users(id),
  sender_company_user_id uuid REFERENCES company_users(id),
  sender_type varchar(20) NOT NULL,
  sender_name varchar(150) NOT NULL,
  message text NOT NULL,
  created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT support_request_messages_sender_check CHECK (
    (sender_user_id IS NOT NULL AND sender_company_user_id IS NULL)
    OR (sender_user_id IS NULL AND sender_company_user_id IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS support_request_messages_ticket_created_idx
  ON support_request_messages (support_request_id, created_at, id);
