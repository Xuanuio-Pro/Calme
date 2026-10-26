import os
import requests

assets = {
    # Original assets
    "avatar.png": "http://localhost:3845/assets/5ffb75e9787d6c305f05b469114e7aeef5ed7222.png",
    "settings.svg": "http://localhost:3845/assets/313530d0d676a9dbe06c97363f59ddb73219d311.svg",
    "notification.svg": "http://localhost:3845/assets/95658689e5d37cb63e892a69f06fe0a306264a03.svg",
    "smile.svg": "http://localhost:3845/assets/e381b23d9fce7cb43005b5d5c3ceebfb222bf5e4.svg",
    "book.svg": "http://localhost:3845/assets/a9aaebfacb674115a6a468b2ff06f58f7408a352.svg",
    "comments.svg": "http://localhost:3845/assets/cae0f29c3126fca4739f7f76b81457b39c3f6066.svg",
    "mailbox.svg": "http://localhost:3845/assets/35f3b3bc40f0b5c8d78f61cc7c3d3d73aa472eb5.svg",
    "quote_mark.svg": "http://localhost:3845/assets/7597d76959e6a0ef26b0773929a7cfd5d0e41b74.svg",
    
    # New Bottom Nav assets
    "nav_home_new.svg": "http://localhost:3845/assets/ec7122df3005cab03932233ee132e8e00cf97e2b.svg",
    "nav_ai_new.svg": "http://localhost:3845/assets/4597cace06a452f747db3f1a90af6f146888b7b3.svg",
    "nav_edu_new.svg": "http://localhost:3845/assets/2e749aa424f86daff4ad694ff4e422a8c456a488.svg",
    "nav_profile_new.svg": "http://localhost:3845/assets/0ed55f5072b9fb2a661b0add498babaa1a146086.svg",
    "nav_edit_center.svg": "http://localhost:3845/assets/b01ac3ef8116cfc9b83f6ea9bc5c95483122fe84.svg" 
}

os.makedirs("public/assets", exist_ok=True)

for name, url in assets.items():
    try:
        r = requests.get(url, timeout=5)
        if r.status_code == 200:
            with open(f"public/assets/{name}", "wb") as f:
                f.write(r.content)
            print(f"Downloaded {name}")
        else:
            print(f"Failed {name}: {r.status_code}")
    except Exception as e:
        print(f"Error {name}: {e}")
