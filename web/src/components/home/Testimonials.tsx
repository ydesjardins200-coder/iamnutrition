"use client";

import { useEffect, useState } from "react";
import { testimonialsApi, type Testimonial } from "@/lib/api";
import { Heading, Rise } from "./fx";

/**
 * What real people said (Admin › Témoignages). Nothing at all, not even a title, while none is published.
 * Never an invented one, and no star rating: nobody gave any.
 */
export function Testimonials() {
  const [list, setList] = useState<Testimonial[]>([]);
  useEffect(() => { testimonialsApi.published().then(setList).catch(() => {}); }, []);
  if (list.length === 0) return null;
  return (
    <section aria-labelledby="temoignages-titre" className="pt-20 lg:pt-28">
      <div className="mx-auto flex w-full max-w-[1240px] flex-col gap-10 px-5 sm:px-8">
        <Heading id="temoignages-titre" center kicker="Témoignages" title="Ce qu'ils en disent." />
        <ul className={`grid gap-5 ${list.length === 1 ? "mx-auto max-w-2xl" : list.length === 2 ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-3"}`}>
          {list.map((t, i) => (
            <li key={t.id}>
              <Rise i={i % 3} className="h-full">
                <figure className="flex h-full flex-col gap-5 rounded-[26px] border border-line bg-surface p-6 sm:p-7">
                  <blockquote className="flex-1 whitespace-pre-line break-words text-[1.05rem] leading-relaxed text-[#33503f]">«&nbsp;{t.text}&nbsp;»</blockquote>
                  <figcaption>
                    <span className="block font-semibold">{t.name}</span>
                    {t.detail && <span className="block text-[0.9rem] text-[#44604f]">{t.detail}</span>}
                  </figcaption>
                </figure>
              </Rise>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
