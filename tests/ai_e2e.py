import asyncio, json, os, shutil, struct, tempfile, urllib.parse, zlib
from playwright.async_api import async_playwright

calls=[]

def _find_chrome():
    env_path = os.environ.get('CHROME_PATH', '').strip()
    if env_path:
        return env_path
    candidates = [
        r'C:\Program Files\Google\Chrome\Application\chrome.exe',
        r'C:\Program Files (x86)\Google\Chrome\Application\chrome.exe',
        os.path.expandvars(r'%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe'),
        r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe',
        r'C:\Program Files\Microsoft\Edge\Application\msedge.exe',
    ]
    for path in candidates:
        if path and os.path.exists(path):
            return path
    for cmd in ('google-chrome', 'chromium', 'chrome', 'msedge'):
        found = shutil.which(cmd)
        if found:
            return found
    return None

def _write_temp_png(path):
    def chunk(tag, data):
        return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xffffffff)
    ihdr = struct.pack('>IIBBBBB', 1, 1, 8, 2, 0, 0, 0)
    idat = zlib.compress(b'\x00\xff\xff\xff')
    with open(path, 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', ihdr) + chunk(b'IDAT', idat) + chunk(b'IEND', b''))

async def main():
    base_url = os.environ.get('E2E_BASE_URL', 'http://localhost:8765').rstrip('/')
    shot_dir = os.environ.get('E2E_SHOT_DIR', '').strip() or tempfile.gettempdir()
    os.makedirs(shot_dir, exist_ok=True)
    receipt_img = os.environ.get('E2E_RECEIPT_IMG', '').strip()
    temp_img = None
    if not receipt_img:
        fd, temp_img = tempfile.mkstemp(suffix='.png')
        os.close(fd)
        _write_temp_png(temp_img)
        receipt_img = temp_img

    chrome_path = _find_chrome()
    launch_opts = {'executable_path': chrome_path} if chrome_path else {}

    try:
        async with async_playwright() as p:
            b=await p.chromium.launch(**launch_opts)
            ctx=await b.new_context(viewport={'width':412,'height':915})
            errs=[]; fails=0
            def ok(n,c):
                nonlocal fails
                if not c: fails+=1
                print('PASS' if c else 'FAIL', n)
            async def gem(route):
                req=route.request; body=json.loads(req.post_data); calls.append((req.url, req.headers.get('x-goog-api-key'), body))
                if 'gemini-3.1-flash-lite' in req.url and MODE['m']=='404':
                    await route.fulfill(status=404, body=json.dumps({'error':{'message':'not found'}}), content_type='application/json'); return
                if MODE['m']=='429':
                    await route.fulfill(status=429, body=json.dumps({'error':{'message':'quota'}}), content_type='application/json'); return
                out={'store_name':'一蘭','branch':'難波店','store_name_ko':'이치란','address':'大阪府大阪市中央区難波1-1-1','phone':'06-6211-0000','date':'2026-11-30','time':'21:05','total':1625,'currency':'JPY'}
                await route.fulfill(status=200, content_type='application/json', body=json.dumps({'candidates':[{'content':{'parts':[{'text':json.dumps(out,ensure_ascii=False)}]}}]}))
            MODE={'m':'ok'}
            await ctx.route('https://generativelanguage.googleapis.com/**', gem)
            await ctx.route('https://api.frankfurter.dev/**', lambda r: r.fulfill(status=200, content_type='application/json', body='[{"date":"2026-11-30","base":"JPY","quote":"KRW","rate":9.2}]'))
            await ctx.route('https://cdn.jsdelivr.net/**', lambda r: r.abort())
            await ctx.route('https://cdnjs.cloudflare.com/**', lambda r: r.abort())
            pg=await ctx.new_page(); pg.on('pageerror',lambda e:errs.append(str(e)))
            await pg.goto(f'{base_url}/index.html'); await pg.wait_for_timeout(800)
            # settings: key + test
            await pg.click('[data-tab=set]'); await pg.fill('#aiKey','TESTKEY'); await pg.dispatch_event('#aiKey','change')
            await pg.click('#aiTest'); await pg.wait_for_timeout(500)
            ok('key test works', '작동합니다' in await pg.text_content('#aiInfo'))
            ok('key sent as header', calls and calls[-1][1]=='TESTKEY' and 'key=' not in calls[-1][0])
            # backup excludes key
            st=await pg.evaluate('JSON.stringify(Ledger._state())'); ok('backup has no key','TESTKEY' not in st)
            # receipt via AI
            await pg.click('[data-tab=add]'); await pg.click('[data-mode=receipt]')
            await pg.set_input_files('#fileGal',receipt_img); await pg.wait_for_timeout(1500)
            ok('amount filled', await pg.input_value('#amt')=='1625')
            ok('time filled', await pg.input_value('#time')=='21:05')
            box=await pg.text_content('#placeBox')
            ok('place from receipt', '이치란' in box and '一蘭 難波店' in box and '06-6211-0000' in box and '영수증' in box)
            links=await pg.eval_on_selector_all('#placeBox a[data-gm]','els=>els.map(e=>[e.textContent,e.href])')
            ok('maps find buttons', len(links)==2 and 'query=06-6211-0000' in links[1][1])
            ok('image sent jpeg', calls[-1][2]['contents'][0]['parts'][0]['inline_data']['mime_type']=='image/jpeg')
            # go to maps (saves draft), then share returns
            await pg.evaluate("document.querySelectorAll('#placeBox a[data-gm]').forEach(a=>a.removeAttribute('target'))")
            await pg.evaluate("document.querySelector('#placeBox a[data-gm]').href='about:blank'")
            await pg.click('#placeBox a[data-gm]'); await pg.wait_for_timeout(300)
            share='一蘭 なんば店\n〒542-0076 大阪府大阪市中央区難波１丁目８−１６\nhttps://maps.app.goo.gl/real1'
            await pg.goto(f'{base_url}/index.html?text='+urllib.parse.quote(share)); await pg.wait_for_timeout(1000)
            ok('draft amount kept after share', await pg.input_value('#amt')=='1625')
            box=await pg.text_content('#placeBox')
            ok('place replaced by maps', '一蘭 なんば店' in box and '〒542-0076' in box and '구글맵' in box)
            ok('ko and phone kept', '이치란' in box and '06-6211-0000' in box)
            href=await pg.get_attribute('#placeBox a[data-gm]','href'); ok('maps link real', href=='https://maps.app.goo.gl/real1')
            await pg.click('#saveBtn'); await pg.wait_for_timeout(300)
            e=await pg.evaluate('Ledger._state().expenses.slice(-1)[0]')
            ok('saved expense', e['amount']==1625 and e['place']['url']=='https://maps.app.goo.gl/real1' and e['place']['src']=='share')
            # model fallback on 404
            MODE['m']='404'; calls.clear()
            await pg.click('[data-mode=receipt]'); await pg.set_input_files('#fileGal',receipt_img); await pg.wait_for_timeout(1500)
            ok('fallback model used', any('gemini-3.5-flash' in c[0] for c in calls) and await pg.input_value('#amt')=='1625')
            # 429 -> falls back to on-device (engine blocked -> message)
            MODE['m']='429'; await pg.click('#placeClr'); await pg.fill('#amt','')
            await pg.set_input_files('#fileGal',receipt_img); await pg.wait_for_timeout(2500)
            stt=await pg.text_content('#ocrStatus'); ok('429 message + fallback', '429' in stt and '기기 안' in stt)
            # v2.5.0: module switch -> places guide -> filter -> detail -> ledger prefill
            await pg.click('#mainNav [data-mod=places]'); await pg.wait_for_timeout(600)
            ok('places loaded', await pg.locator('#pMain .pcard').count() > 0)
            await pg.click('#pIntents [data-int=eat]'); await pg.wait_for_timeout(200)
            await pg.click('#pTogVer'); await pg.wait_for_timeout(200)
            await pg.locator('#pMain .pcard').first.click(); await pg.wait_for_timeout(200)
            ok('verified place has dir link', await pg.locator('#pMain a:has-text("좌표 길찾기")').count() == 1)
            await pg.click('#pToLedger'); await pg.wait_for_timeout(300)
            ok('prefill returns to ledger add', await pg.locator('#mod-ledger.on').count() == 1 and await pg.locator('#tab-add.on').count() == 1)
            pbox = await pg.text_content('#placeBox')
            ok('prefill place box filled', len(pbox.strip()) > 0 and '가이드' in pbox)
            await pg.screenshot(path=os.path.join(shot_dir, 'ai_settings.png'))
            print('errors',errs); await b.close(); return fails or len(errs)
    finally:
        if temp_img and os.path.exists(temp_img):
            os.remove(temp_img)

r=asyncio.run(main()); raise SystemExit(1 if r else 0)
