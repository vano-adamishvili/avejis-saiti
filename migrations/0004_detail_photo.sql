-- მთავარ გვერდზე პროექტის საერთო ხედის გვერდით საჩვენებელი დეტალის ფოტო (არასავალდებულო)
ALTER TABLE projects ADD COLUMN detail_photo_id INTEGER;
-- მთავარი გვერდის ახალი სათაური (მხოლოდ თუ მფლობელს წინა საწყისი ტექსტი არ შეუცვლია) და სლოგანი
UPDATE settings SET value = 'ავეჯი თქვენი სივრცისთვის' WHERE key = 'hero_title' AND value = 'თქვენს ზომებზე შექმნილი ავეჯი';
INSERT OR IGNORE INTO settings (key, value) VALUES ('hero_lead', 'თქვენ ირჩევთ, ჩვენ ვქმნით თქვენი გემოვნებით.');
