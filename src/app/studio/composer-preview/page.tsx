import { HeroComposer } from "@/components/composer/HeroComposer";
export default function P() {
  return (
    <div>
      <section className="bg-ink px-5 py-24"><div className="mx-auto max-w-3xl"><HeroComposer autoFocus /></div></section>
      <section className="bg-paper px-5 py-24"><div className="mx-auto max-w-3xl"><HeroComposer tone="day" /></div></section>
    </div>
  );
}
