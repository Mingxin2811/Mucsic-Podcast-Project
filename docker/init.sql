\getenv app_password SOUNDWAVE_PASSWORD
CREATE ROLE soundwave LOGIN PASSWORD :'app_password';
ALTER DATABASE soundwave OWNER TO soundwave;
