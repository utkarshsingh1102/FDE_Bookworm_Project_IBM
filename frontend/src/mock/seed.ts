import type { Book, BookFormat, Brand, Category, CategoryRef } from '../api/types';

const PRIMARY = [
  'Romance', 'Mystery', 'Science Fiction', 'Fantasy', 'Historical', 'Biography', 'Self-help', 'Memoir',
  'Travel', 'Cooking', "Children's", 'Young Adult', 'Comics & Graphic Novels', 'Poetry', 'Drama',
  'Science', 'Philosophy', 'Religion', 'Language Learning',
];
const GENRES = ['Fiction', 'Non-fiction', 'Thriller', 'Horror', 'Love'];

export const slugify = (s: string) =>
  s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const allCats: CategoryRef[] = [...PRIMARY, ...GENRES].map((name, i) => ({ id: i + 1, name, slug: slugify(name) }));
const cat = (name: string) => allCats.find((c) => c.name === name)!;

const COVER_COLORS = ['#f2ece1', '#c8281c', '#0f7283', '#14363f', '#4a2a4e', '#0d2a45', '#ffd21f', '#1d3b3c', '#f77f00', '#6b1f2a'];
const TEXT_COLORS = ['#161616', '#ffffff', '#ffd21f', '#e6e6c8', '#f4c6a6', '#ffffff', '#161616', '#d8efe0', '#161616', '#ffe3a3'];

export function coverFor(title: string, author: string, idx: number): string {
  const bg = COVER_COLORS[idx % COVER_COLORS.length];
  const fg = TEXT_COLORS[idx % TEXT_COLORS.length];
  const words = title.toUpperCase().split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > 11 && cur) { lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim();
  }
  if (cur) lines.push(cur);
  const text = lines
    .map((l, i) => `<text x="150" y="${120 + i * 38}" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="32" fill="${fg}">${l.replace(/&/g, '&amp;')}</text>`)
    .join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="450" viewBox="0 0 300 450"><rect width="300" height="450" fill="${bg}"/>${text}<circle cx="150" cy="300" r="44" fill="${fg}" opacity=".18"/><text x="150" y="410" text-anchor="middle" font-family="Georgia, serif" font-weight="700" font-size="20" letter-spacing="2" fill="${fg}">${author.toUpperCase()}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

interface Row {
  t: string; a: string; d: string; p: number; f: BookFormat; c: string[]; days?: number;
  best?: boolean; neu?: boolean; lang?: string; stock?: number;
}
const rows: Row[] = [
  { t: 'The Art of Focus', a: 'Arjun Patel', d: 'Practical guide to mastering focus & boosting productivity every day.', p: 399, f: 'Paperback', c: ['Self-help', 'Non-fiction'], best: true },
  { t: 'The Art of Learning', a: 'Raj Patel', d: 'Master the mindset and methods for effective lifelong learning.', p: 259, f: 'Paperback', c: ['Self-help', 'Non-fiction'] },
  { t: 'The Path to Success', a: 'James Wright', d: 'A practical guide to achieving goals with clarity and confidence.', p: 359, f: 'Paperback', c: ['Self-help', 'Non-fiction'], best: true },
  { t: 'The Midnight Hour', a: 'James Adams', d: "Haunting tale of a man's journey & the shadows of a forgotten past.", p: 299, f: 'Paperback', c: ['Mystery', 'Fiction', 'Thriller', 'Horror'], best: true },
  { t: 'Beneath the Stars', a: 'Jessica Martin', d: 'A heartwarming tale, where two souls discover who you need.', p: 499, f: 'Hard Cover', c: ['Romance', 'Fiction', 'Love', 'Drama'], best: true },
  { t: 'The Final Frontier', a: 'Laura Mitchell', d: 'A mission to space secrets to change humanity forever.', p: 359, f: 'Paperback', c: ['Science Fiction', 'Fiction', 'Thriller'], best: true },
  { t: 'Joy of Minimalism', a: 'Daniel Reed', d: 'Declutter your life to uncover peace, clarity, and joy.', p: 149, f: 'Paperback', c: ['Self-help', 'Non-fiction'], neu: true },
  { t: 'The Vanishing House', a: 'Clara Nelson', d: 'A chilling mystery unfolds within a house that disappears.', p: 99, f: 'eBook', c: ['Mystery', 'Fiction', 'Horror'], neu: true, days: 0 },
  { t: 'The Lost Kitten', a: 'Emily Parker', d: 'A heartwarming tale of courage, friendship, and feline adventure.', p: 339, f: 'Hard Cover', c: ["Children's", 'Fiction'], neu: true },
  { t: 'Dragons of the Ember Coast', a: 'Aria Stone', d: 'A smuggler and a dragon rider race to stop a war.', p: 449, f: 'Paperback', c: ['Fantasy', 'Fiction'] },
  { t: 'Letters from Lahore', a: 'Meera Khan', d: 'A sweeping family saga across a divided subcontinent.', p: 379, f: 'Paperback', c: ['Historical', 'Fiction'], lang: 'English' },
  { t: 'Wanderlight', a: 'Kabir Rao', d: 'Slow travel essays from forty trains and one very old backpack.', p: 289, f: 'Paperback', c: ['Travel', 'Non-fiction'] },
  { t: 'Spice Route Kitchen', a: 'Anita Desai', d: 'Home-style recipes from the coasts of India.', p: 599, f: 'Hard Cover', c: ['Cooking', 'Non-fiction'] },
  { t: 'Cosmos in a Cup', a: 'Dr. Rhea Menon', d: 'Everyday physics, explained over a cup of chai.', p: 329, f: 'Paperback', c: ['Science', 'Non-fiction'], neu: true },
  { t: 'Quiet Mind', a: 'Swami Arun', d: 'Short reflections on stillness, breath and meaning.', p: 199, f: 'eBook', c: ['Philosophy', 'Religion', 'Non-fiction'], days: 0 },
  { t: 'Sixteen Summers', a: 'Priya Nair', d: 'A first love, a coastal town, and the summer that changed everything.', p: 279, f: 'Paperback', c: ['Young Adult', 'Romance', 'Fiction'] },
  { t: 'Hola Hindi', a: 'Sunil Verma', d: 'Learn conversational Hindi in thirty days.', p: 249, f: 'Paperback', c: ['Language Learning', 'Non-fiction'], lang: 'Hindi' },
  { t: 'Monsoon Verses', a: 'Tara Sen', d: 'Poems about rain, return and remembering.', p: 179, f: 'Paperback', c: ['Poetry'] },
  { t: 'My Life in Margins', a: 'Nikhil Joshi', d: 'A memoir of a bookseller who never wanted to leave the shop.', p: 319, f: 'Hard Cover', c: ['Memoir', 'Biography', 'Non-fiction'] },
  { t: 'Captain Comet', a: 'Rohan Das', d: 'The graphic adventures of a space-faring postal worker.', p: 229, f: 'Paperback', c: ['Comics & Graphic Novels', "Children's", 'Fiction'], neu: true },
  { t: 'The Stage Door', a: 'Leela Iyer', d: 'Backstage drama in a small-town theatre company.', p: 269, f: 'Paperback', c: ['Drama', 'Fiction'] },
  { t: 'Echoes of Orion', a: 'Laura Mitchell', d: 'The crew of the Orion discovers a signal from the past.', p: 389, f: 'Hard Cover', c: ['Science Fiction', 'Fiction'] },
  { t: 'The Silent Witness', a: 'Clara Nelson', d: 'A detective, a locked room and a witness who will not speak.', p: 309, f: 'Paperback', c: ['Mystery', 'Thriller', 'Fiction'] },
  { t: 'Atomic Habits for Teens', a: 'Arjun Patel', d: 'Build tiny habits that quietly compound into big results.', p: 219, f: 'eBook', c: ['Self-help', 'Young Adult', 'Non-fiction'], days: 0 },
];

const authorNames = Array.from(new Set(rows.map((r) => r.a))).sort();
export const authors: { id: number; name: string }[] = authorNames.map((name, i) => ({ id: i + 1, name }));

export const books: (Book & { _isoPublished: number })[] = rows.map((r, i) => {
  const author = authors.find((a) => a.name === r.a)!;
  const days = r.days ?? (i % 3 === 0 ? 3 : i % 3 === 1 ? 4 : 5);
  return {
    id: i + 1,
    title: r.t,
    author,
    description: r.d,
    price: r.p,
    language: r.lang ?? 'English',
    format: r.f,
    coverImageUrl: coverFor(r.t, r.a, i),
    stock: 40,
    deliveryDays: days,
    deliveryDate: '',
    isBestseller: !!r.best,
    isNewLaunch: !!r.neu,
    categories: r.c.map(cat),
    _isoPublished: i,
  };
});

export function categoriesList(primaryOnly: boolean): Category[] {
  return allCats
    .filter((c) => !primaryOnly || PRIMARY.includes(c.name))
    .map((c) => ({
      ...c,
      isPrimary: PRIMARY.includes(c.name),
      bookCount: books.filter((b) => b.categories.some((x) => x.id === c.id)).length,
    }));
}
export function brandsList(): Brand[] {
  return authors.map((a) => ({ ...a, bookCount: books.filter((b) => b.author.id === a.id).length }));
}
