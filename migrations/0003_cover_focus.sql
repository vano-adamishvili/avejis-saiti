-- გარეკანზე ფოტოს ფოკუსი ("x% y%"): რომელი ნაწილი ჩანდეს ჭრისას
ALTER TABLE projects ADD COLUMN cover_focus TEXT;
-- გარეკანის ახალი ტექსტი (მხოლოდ თუ მფლობელს ძველი საწყისი ტექსტი არ შეუცვლია)
UPDATE settings SET value = 'თქვენს ზომებზე შექმნილი ავეჯი' WHERE key = 'hero_title' AND value = 'ავეჯი თქვენი სივრცისთვის';
INSERT OR IGNORE INTO settings (key, value) VALUES ('hero_kicker', 'ავეჯი შეკვეთით');
