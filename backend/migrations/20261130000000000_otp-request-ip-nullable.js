export function up(pgm) {
  pgm.sql('ALTER TABLE public.otp_challenges ALTER COLUMN request_ip DROP NOT NULL');
}

export function down(pgm) {
  pgm.sql('ALTER TABLE public.otp_challenges ALTER COLUMN request_ip SET NOT NULL');
}
