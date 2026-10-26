"""Validate before writing; default imports into an empty quiz database only."""
import argparse
import asyncio
import json
from pathlib import Path
import asyncpg
from app.core.config import get_settings


def read_quiz(json_file):
    data = json.loads(Path(json_file).read_text(encoding="utf-8-sig"))
    levels = data.get("files")
    if not isinstance(levels, list) or not levels:
        raise ValueError("files must be a non-empty array")
    seen = set()
    for level in levels:
        fid = level.get("file_id")
        if not isinstance(fid, str) or not fid or len(fid) > 50 or fid in seen:
            raise ValueError("file_id must be unique and at most 50 characters")
        seen.add(fid)
        if not isinstance(level.get("set_number"), int) or not isinstance(level.get("set_title"), str):
            raise ValueError("Invalid quiz title/set_number")
        questions = level.get("questions")
        if not isinstance(questions, list):
            raise ValueError("questions must be an array")
        qids = set()
        for q in questions:
            qid = q.get("question_id")
            if not isinstance(qid, str) or not qid or len(qid)>50 or qid in qids:
                raise ValueError(f"Invalid/duplicate question ID in {fid}")
            qids.add(qid)
            if q.get("question_type") not in {"multiple_choice", "fill_blank", "matching", "ordering"} or not q.get("prompt"):
                raise ValueError(f"Invalid question {qid}")
            if not isinstance(q.get("options", []), list) or not isinstance(q.get("interaction", {}), dict):
                raise ValueError(f"Invalid options/interaction in {qid}")
    # Empty levels cannot be completed; omit them so the unlock chain has no gaps.
    return [level for level in levels if level["questions"]]


async def import_quiz(json_file=None, dry_run=False, replace=False, yes=False):
    levels = read_quiz(json_file or Path(__file__).with_name("file1.json"))
    if not levels:
        raise ValueError("No playable quiz levels")
    if dry_run:
        print(f"Validated {len(levels)} levels, {sum(len(l['questions']) for l in levels)} questions")
        return
    if replace and not yes:
        raise ValueError("Replacement requires both --replace and --yes")
    conn = await asyncpg.connect(get_settings().DATABASE_URL.replace("postgresql+asyncpg://", "postgresql://"))
    try:
        async with conn.transaction():
            await conn.execute("LOCK TABLE quiz_levels, quiz_questions, quiz_level_progress, quiz_attempts IN ACCESS EXCLUSIVE MODE")
            if await conn.fetchval("SELECT count(*) FROM quiz_levels"):
                if not replace:
                    print("Quiz already populated: skipped, progress preserved")
                    return
                if await conn.fetchval("SELECT EXISTS(SELECT 1 FROM quiz_level_progress) OR EXISTS(SELECT 1 FROM quiz_attempts)"):
                    raise ValueError("Cannot replace quiz with existing user progress/attempts")
                await conn.execute("DELETE FROM quiz_levels")
            for order, level in enumerate(levels, 1):
                lid = await conn.fetchval("""INSERT INTO quiz_levels(file_id,set_number,set_title,tags,is_active,unlock_order)
                    VALUES($1,$2,$3,$4::jsonb,true,$5) RETURNING id""",
                    level['file_id'],level['set_number'],level['set_title'],json.dumps(level.get('tags',[])),order)
                for index, q in enumerate(level['questions']):
                    await conn.execute("""INSERT INTO quiz_questions(level_id,question_id,question_type,prompt,options,
                        correct_option_id,correct_option_text,explanation,interaction,order_index)
                        VALUES($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9::jsonb,$10)""",
                        lid,q['question_id'],q['question_type'],q['prompt'],json.dumps(q.get('options',[])),
                        q.get('correct_option_id'),q.get('correct_option_text'),q.get('explanation'),json.dumps(q.get('interaction',{})),index)
        print(f"Imported {len(levels)} levels, {sum(len(l['questions']) for l in levels)} questions")
    finally:
        await conn.close()


if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--json-file')
    parser.add_argument('--dry-run',action='store_true')
    parser.add_argument('--replace',action='store_true')
    parser.add_argument('--yes',action='store_true')
    args=parser.parse_args()
    asyncio.run(import_quiz(args.json_file,args.dry_run,args.replace,args.yes))
