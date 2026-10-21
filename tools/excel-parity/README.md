# Parity tests with Dom's Excel

Prerequisites: Python 3 + openpyxl + msoffcrypto-tool, LibreOffice (python3-uno).

```bash
# 1. Decrypt a copy (never commit the .xlsm)
python3 -c "import msoffcrypto; f=msoffcrypto.OfficeFile(open('PLAN_ALIMENTAIRE_VRAI.xlsm','rb')); f.load_key(password='***'); f.decrypt(open('/tmp/plan.xlsm','wb'))"
mkdir -p /tmp/parity/in /tmp/parity/out
# 2. Inject the profiles (one copy per case)
python3 make_cases.py /tmp/plan.xlsm /tmp/parity/in
# 3. Recalculate with LibreOffice headless
python3 recalc.py /tmp/parity/in /tmp/parity/out
# 4. Extract the expected values
python3 extract.py /tmp/parity/out ../../api/tests/IamNutrition.Tests/Fixtures/excel-parity-cases.json
```
