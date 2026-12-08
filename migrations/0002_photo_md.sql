-- საშუალო ზომის ფოტო (პროექტის გვერდისა და ტელეფონზე სრულეკრანიანი ხედისთვის)
ALTER TABLE photos ADD COLUMN key_md TEXT;
UPDATE photos SET key_md = replace(key_sm, '-sm.jpg', '-md.jpg') WHERE key_sm LIKE 'seed/%-sm.jpg';
