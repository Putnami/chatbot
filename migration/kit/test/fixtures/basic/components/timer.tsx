"use client";
import { useRef } from "react";
export function Timer() {
  const ref = useRef<number>();
  return <span>{ref.current}</span>;
}
