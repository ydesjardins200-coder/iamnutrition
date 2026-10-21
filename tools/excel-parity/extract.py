import openpyxl, sys, json, warnings; warnings.filterwarnings('ignore')
outdir, dest = sys.argv[1], sys.argv[2]
cases=json.load(open(outdir.replace('/out','/in')+'/cases.json'))
res=[]
for i,c in enumerate(cases):
    wb=openpyxl.load_workbook(f'{outdir}/case{i}.xlsx',data_only=True)
    m=wb['Calcul Macro']; k=wb['Kcal exercice']; e=wb['Calcul Eau']; p=wb['PLAN ALIMENTAIRE']; t=wb['Tableau de bord']
    v=lambda ws,a: ws[a].value
    sexH = c['sex']=='H'
    exp=dict(
      weightKg=v(m,'O11'), heightCm=v(m,'O12'), exerciseKcal=v(k,'G8'),
      tdee=v(m,'O15') if sexH else v(m,'O14'),
      proteinMinG=v(m,'F10'), proteinMaxG=v(m,'F13'), proteinRefG=v(m,'J19') if sexH else v(m,'N19'),
      fatMinG=v(m,'I14') if sexH else v(m,'I9'), fatMaxG=v(m,'I15') if sexH else v(m,'I10'),
      carbMinG=v(m,'L14') if sexH else v(m,'L9'), carbMaxG=v(m,'L15') if sexH else v(m,'L10'),
      fatRefG=v(m,'L19') if sexH else v(m,'P19'), carbRefG=v(m,'K19') if sexH else v(m,'O19'),
      waterOz=v(e,'G10'), waterL=v(e,'H10'), waterCups=v(e,'I10'),
      dashboardTdee=v(t,'U40') if sexH else v(t,'U56'),
      mealProteinG=v(p,'B16'), mealCarbG=v(p,'C16'), mealFatG=v(p,'D16'), mealKcal=v(p,'E16'),
    )
    res.append(dict(input=dict(age=c['age'],sex='M' if sexH else 'F',heightFeet=c['ft'],heightInches=c['inch'],weightLb=c['lb'],
        activityFactor=c['factor'],exerciseMinutes=c['ex'],meal=[dict(row=r,food=n,qty=q) for r,n,q in c['meal']]),expected=exp))
json.dump(res,open(dest,'w'),ensure_ascii=False,indent=1)
for r in res: print(r['input']['sex'],r['input']['age'],{k:(round(x,2) if isinstance(x,float) else x) for k,x in r['expected'].items()})
