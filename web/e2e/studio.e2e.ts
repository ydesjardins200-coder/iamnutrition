import { test, expect } from "@playwright/test";
import { expectNoOverflow, loginAdmin } from "./helpers";

test("studio : copie indépendante, révision et changement de version", async ({page})=>{
  const api=page.request;
  await loginAdmin(api);
  const name="Studio "+Date.now();
  const base="/api/admin/training/programs";
  const original=await api.post(base,{data:{name,goal:"Strength",level:"Beginner",place:"Home"}});
  expect(original.ok()).toBeTruthy();
  const {id}=await original.json();
  let copy="";
  try {
    const exercises=await (await api.get("/api/admin/training/exercises")).json();
    const added=await api.post(base+"/"+id+"/items",{data:{dayIndex:0,exerciseId:exercises[0].exercise.id}});
    expect(added.ok()).toBeTruthy();
    expect((await api.put(base+"/"+id,{data:{summary:"Séance de démonstration"}})).ok()).toBeTruthy();
    await page.goto("/admin/studio");
    await page.getByRole("searchbox",{name:"Rechercher dans le studio"}).fill(name);
    await page.getByRole("button",{name:/Mes créations/}).click();
    await expect(page.getByRole('link',{name,exact:true})).toBeVisible();
    await expectNoOverflow(page);
    await page.getByRole("button",{name:"Dupliquer "+name,exact:true}).click();
    const dialog=page.getByRole("dialog");
    const title=dialog.getByLabel("Nom de la copie");
    await title.fill(name);
    await title.pressSequentially(" bis",{delay:50});
    await expect(title).toHaveValue(name+" bis");
    await dialog.getByRole("button",{name:"Créer la copie"}).click();
    await page.waitForURL("**/admin/entrainement/*");
    copy=page.url().split("/").pop()!;
    expect(copy).not.toEqual(id);
    const clone=await (await api.get(base+"/"+copy)).json();
    expect(clone.meta.isPublished).toBe(false);
    expect(clone.plan.days[0].items).toHaveLength(1);
    expect((await (await api.get(base+"/"+id)).json()).meta.name).toBe(name);

    await page.goto("/admin/studio");
    await page.getByRole("searchbox",{name:"Rechercher dans le studio"}).fill(name+" bis");
    const read=page.getByRole("button",{name:"Relire",exact:true});
    await read.click();
    await dialog.getByRole("button",{name:"Soumettre à la révision"}).click();
    await expect(page.getByText("En révision",{exact:true})).toBeVisible();
    await read.click();
    await dialog.getByRole("combobox").selectOption("photo");
    await dialog.getByRole("button",{name:"Demander des corrections"}).click();
    await expect(page.getByRole("listitem").getByText("Visuels à revoir",{exact:true})).toBeVisible();
    await read.click();
    await dialog.getByRole("button",{name:"Soumettre à la révision"}).click();
    await expect(page.getByText("En révision",{exact:true})).toBeVisible();
    await read.click();
    const approve=dialog.getByRole("button",{name:"Approuver cette version"});
    await expect(approve).toBeDisabled();
    await dialog.getByRole("checkbox").check();
    await approve.click();
    await expect(page.getByText("Approuvé",{exact:true})).toBeVisible();
    expect((await api.put(base+"/"+copy,{data:{summary:"Séance modifiée"}})).ok()).toBeTruthy();
    const rows=await (await api.get("/api/admin/studio")).json();
    expect(rows.find((r:{id:string})=>r.id===copy).state).toBe("draft");
    // The action log is for people: words and the plan's name, no internal code.
    await page.goto("/admin/journal");
    const line=page.getByRole("listitem").filter({hasText:name+" bis"});
    await expect(line.filter({hasText:"a approuvé"})).toHaveCount(1);
    await expect(line.filter({hasText:"a demandé des corrections à"})).toContainText("visuels à revoir");
    await expect(page.getByText(/studio\./)).toHaveCount(0);
  } finally {
    if(copy && copy!==id)await api.delete(base+"/"+copy);
    await api.delete(base+"/"+id);
  }
});

test("studio : la copie d’un plan alimentaire reste un brouillon",async({page})=>{
  const api=page.request;
  await loginAdmin(api);
  const base="/api/admin/plan-templates";
  const source=await api.post(base,{data:{name:"Menu test",kind:"SingleDay",goal:"Maintain"}});
  expect(source.ok()).toBeTruthy();
  const {id}=await source.json();
  let copy="";
  try{
    const result=await api.post("/api/admin/studio/food/"+id+"/copy",{data:{name:"Autre menu"}});
    expect(result.ok()).toBeTruthy();
    copy=(await result.json()).id;
    expect(copy).not.toEqual(id);
    const meta=await (await api.get(base+"/"+copy+"/meta")).json();
    expect(meta).toMatchObject({name:"Autre menu",isPublished:false,kind:"SingleDay"});
  }finally{
    if(copy && copy!==id)await api.delete(base+"/"+copy);
    await api.delete(base+"/"+id);
  }
});
