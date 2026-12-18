export async function listItems(q: string | null) {
  const res = await fetch(`https://api.example.com/items?q=${q ?? ""}`, { next: { revalidate: 60 } });
  return res.json();
}
