export default async function OrdersPage() {
  const orders = await fetch("https://api.example.com/orders").then((r) => r.json());
  return <pre>{JSON.stringify(orders)}</pre>;
}
