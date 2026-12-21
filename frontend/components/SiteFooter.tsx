import Link from "next/link";
import { BrandMark } from "@/components/BrandMark";
import { FooterAuthLinks } from "@/components/FooterAuthLinks";
import { FooterCartLink } from "@/components/FooterCartLink";
export function SiteFooter() {
  return <footer className="kit-footer">
    <div className="kit-footer-brand"><Link className="kit-logo" href="/"><BrandMark /><span>QLC</span></Link></div>
    <nav aria-label="Ссылки в подвале"><Link href="/">Курсы</Link><Link href="/profile">Моё обучение</Link><FooterCartLink /><FooterAuthLinks /></nav>
    <div className="kit-footer-bottom"><span>© {new Date().getFullYear()} QLC</span><a href="#main-content">Наверх ↑</a></div>
  </footer>;
}
