-- F1_Q6 expected "tác động vật lý" but its word bank only offers "vật lý" (as the prompt says),
-- so nobody could answer it. Only rewrite the exact broken value; edited content is left alone.
UPDATE quiz_questions
SET interaction = jsonb_set(
        jsonb_set(interaction, '{sentence_answers}', '["vật lý", "tinh thần"]'::jsonb),
        '{sentence_template}',
        to_jsonb('Bạo lực không chỉ là tác động [vật lý] mà còn là tổn thương về [tinh thần].'::text))
WHERE question_id = 'F1_Q6'
  AND interaction -> 'sentence_answers' = '["tác động vật lý", "tinh thần"]'::jsonb;
