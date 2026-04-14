import os
import re

directory = r'd:\cool\New folder\backend\app\db\migrations\versions'
for root, _, files in os.walk(directory):
    for file in files:
        if file.endswith('.py'):
            path = os.path.join(root, file)
            with open(path, 'r', encoding='utf-8') as f:
                content = f.read()
            new_content = re.sub(r' *op\.execute\([\'\"].*?CREATE TYPE.*?[\'\"]\)\r?\n', '', content)
            
            if new_content != content:
                with open(path, 'w', encoding='utf-8') as f:
                    f.write(new_content)
                print('Fixed', path)

import asyncio
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy import text
import dotenv
dotenv.load_dotenv(r'..\.env')
from app.core.config import settings

async def drop_all():
    engine = create_async_engine(settings.DATABASE_URL)
    async with engine.begin() as conn:
        await conn.execute(text('DROP SCHEMA public CASCADE;'))
        await conn.execute(text('CREATE SCHEMA public;'))
    await engine.dispose()

asyncio.run(drop_all())
