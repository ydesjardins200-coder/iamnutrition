import type { Metadata } from "next";
import { Objectives } from "@/components/features/Objectives";

const title = "Objectifs et résultats";
const description = "Explore un bilan de 12 semaines, compare tes repères nutritionnels et planifie tes repas et tes séances avec I AM Nutrition.";

export const metadata: Metadata = {
 title, description, alternates: {canonical:"/objectifs"},
 openGraph:{title,description,url:"/objectifs",images:["/v8/summit.webp"]}
};

export default function Page(){return <Objectives/>;}
