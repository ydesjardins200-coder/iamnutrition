import openpyxl, sys, json, warnings, random
warnings.filterwarnings('ignore')
src, outdir = sys.argv[1], sys.argv[2]
EX_CELLS = ['F16','H16','J16','L16','F24','H24','J24','L24','F32','H32','J32','L32']
EX_CODES = ['walk_5kmh','jog_moderate','run_10_12kmh','weights','stair_sim','bike_moderate','bike_intense','step','elliptical_light','elliptical_medium','elliptical_vigorous','weights_circuit']
random.seed(42)
cases = [
 dict(age=35,sex='H',ft=5,inch=10,lb=180,factor=1.0,ex={}),
 dict(age=35,sex='H',ft=5,inch=10,lb=180,factor=1.25,ex={'weights':60}),
 dict(age=28,sex='F',ft=5,inch=4,lb=140,factor=1.12,ex={'walk_5kmh':30}),
 dict(age=52,sex='F',ft=5,inch=6,lb=175,factor=1.0,ex={}),
 dict(age=45,sex='H',ft=6,inch=2,lb=230,factor=1.48,ex={'run_10_12kmh':45,'weights':30}),
 dict(age=19,sex='F',ft=5,inch=1,lb=110,factor=1.27,ex={'elliptical_medium':40,'step':20}),
 dict(age=63,sex='H',ft=5,inch=8,lb=195,factor=1.11,ex={'walk_5kmh':60,'bike_moderate':20}),
 dict(age=31,sex='F',ft=5,inch=9,lb=165,factor=1.45,ex={'weights_circuit':45,'stair_sim':15,'bike_intense':30}),
]
# meal: food rows in PLAN ALIMENTAIRE Monday breakfast: B5,B6 (A), B7 (Q), B8-B10 (I) qty F
lm = openpyxl.load_workbook(src, data_only=True)['Liste Macro']
def names(col):
    from openpyxl.utils import column_index_from_string as ci
    c=ci(col); return [(lm.cell(r,c).value,lm.cell(r,c+2).value) for r in range(3,lm.max_row+1) if lm.cell(r,c).value and isinstance(lm.cell(r,c+2).value,(int,float)) and lm.cell(r,c+2).value>0]
A,I,Q = names('A'),names('I'),names('Q')
for i,c in enumerate(cases):
    def pick(lst):
        n,por=random.choice(lst); return n, round(por*random.choice([0.5,1,1.5,2]),2)
    c['meal'] = [ (5,*pick(A)), (6,*pick(A)), (7,*pick(Q)), (8,*pick(I)), (9,*pick(I)), (10,*pick(I)) ]
for i,c in enumerate(cases):
    wb = openpyxl.load_workbook(src, keep_vba=False)
    d = wb['Données initiales']
    d['C8']=c['age']; d['C9']=c['sex']; d['C11']=c['ft']; d['C12']=c['inch']; d['C14']=c['lb']; d['C17']=c['factor']
    k = wb['Kcal exercice']
    for cell,code in zip(EX_CELLS,EX_CODES): k[cell]=c['ex'].get(code,0)
    p = wb['PLAN ALIMENTAIRE']
    for row,name,qty in c['meal']: p[f'B{row}']=name; p[f'F{row}']=qty
    wb.save(f'{outdir}/case{i}.xlsx')
json.dump(cases, open(f'{outdir}/cases.json','w'), ensure_ascii=False, indent=1)
print('ok', len(cases))
