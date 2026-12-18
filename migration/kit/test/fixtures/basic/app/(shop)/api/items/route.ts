import { type NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { listItems } from "./queries";

export const maxDuration = 30;

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const session = await auth();
  if (!session) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.json(await listItems(searchParams.get("q")));
}

export async function POST(request: Request) {
  const body = await request.json();
  return NextResponse.json(body, { status: 201 });
}
