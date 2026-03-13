import os
import glob
import re

base_dir = '/home/ritik-saini/Desktop/localhost/codewithritiksaini/mern/britannica-overseas/Agent-crm/frontend/src'
files = glob.glob(os.path.join(base_dir, '**', '*.jsx'), recursive=True) + glob.glob(os.path.join(base_dir, '**', '*.js'), recursive=True)

for path in files:
    with open(path, 'r') as f:
        content = f.read()

    original = content

    # 1. Fallbacks like: || 'http://localhost:5000/api'
    content = re.sub(r"\|\|\s*['\"]http://localhost:5000/api['\"]", "", content)
    # 2. Fallbacks like: || 'http://localhost:5000'
    content = re.sub(r"\|\|\s*['\"]http://localhost:5000['\"]", "", content)
    # 3. Handle specific pattern in Settings.jsx: (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace('/api', '')
    content = content.replace("(import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace('/api', '')", "import.meta.env.VITE_API_URL?.replace('/api', '')")
    
    # 4. Handle exact string matches where the URL is in single or double quotes
    # e.g. 'http://localhost:5000/api/otp/send' -> `${import.meta.env.VITE_API_URL}/api/otp/send`
    content = re.sub(r"['\"]http://localhost:5000(/.*?)['\"]", r"`${import.meta.env.VITE_API_URL}\1`", content)
    
    # 5. Handle template literals
    # e.g. `http://localhost:5000/api/...` -> `${import.meta.env.VITE_API_URL}/api/...`
    content = content.replace("http://localhost:5000", "${import.meta.env.VITE_API_URL}")

    if content != original:
        with open(path, 'w') as f:
            f.write(content)
        print(f'Updated {path}')
