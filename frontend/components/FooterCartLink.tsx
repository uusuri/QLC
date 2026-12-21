"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { getCart } from "@/services/api";

export function FooterCartLink() {
  const pathname = usePathname();
  const { user } = useAuth();
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!user) { setCount(0); return; }
    let active = true;
    const refresh = () => {
      getCart().then((cart) => { if (active) setCount(cart.courseIds.length); })
        .catch(() => { if (active) setCount(0); });
    };
    refresh();
    window.addEventListener("qlc:cart-updated", refresh);
    return () => { active = false; window.removeEventListener("qlc:cart-updated", refresh); };
  }, [user?.id, pathname]);

  if (count <= 0) return null;
  return <Link href="/checkout">Корзина</Link>;
}
