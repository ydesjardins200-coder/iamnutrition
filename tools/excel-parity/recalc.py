import uno, sys, os, time, subprocess, glob
from com.sun.star.beans import PropertyValue
indir, outdir = sys.argv[1], sys.argv[2]
p = subprocess.Popen(['soffice','--headless','--invisible','--norestore','--accept=socket,host=localhost,port=2002;urp;'])
ctx=None
for _ in range(60):
    try:
        local=uno.getComponentContext()
        r=local.ServiceManager.createInstanceWithContext('com.sun.star.bridge.UnoUrlResolver',local)
        ctx=r.resolve('uno:socket,host=localhost,port=2002;urp;StarOffice.ComponentContext'); break
    except Exception: time.sleep(1)
desk=ctx.ServiceManager.createInstanceWithContext('com.sun.star.frame.Desktop',ctx)
def pv(n,v): x=PropertyValue(); x.Name=n; x.Value=v; return x
for f in sorted(glob.glob(indir+'/case*.xlsx')):
    doc=desk.loadComponentFromURL(uno.systemPathToFileUrl(os.path.abspath(f)),'_blank',0,(pv('Hidden',True),))
    doc.calculateAll()
    out=os.path.abspath(os.path.join(outdir,os.path.basename(f)))
    doc.storeToURL(uno.systemPathToFileUrl(out),(pv('FilterName','Calc MS Excel 2007 XML'),))
    doc.close(True); print('done',f)
desk.terminate(); p.wait(timeout=30)
