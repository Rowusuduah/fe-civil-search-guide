# Improved Prompt Additions

1. Specify the handbook edition and page reference convention.
Use FE Reference Handbook 10.5 and report printed handbook page numbers; note the PDF-page offset only when helpful.

2. Filter by the current FE Civil specification before expanding concepts.
Prioritize only current FE Civil topics effective July 2020 unless a non-spec handbook section directly improves lookup speed.

3. Use one row per concept-location.
If the same concept appears in multiple handbook sections, create separate rows for each location.

4. Distinguish exact handbook terms from external synonyms.
Add a field like `term_type` with values such as `exact_handbook`, `prep_synonym`, `textbook_synonym`, or `symbol_search`.

5. Test every candidate term against the extracted PDF text.
Keep a term only if it literally hits the intended page or clearly maps to an exact handbook term that does.

6. Add quality scores.
Include `uniqueness_score`, `exam_relevance_score`, and `search_speed_score`.

7. Add ambiguity handling.
If a keyword hits multiple unrelated places, replace it with a narrower term and note the ambiguity.

8. Add a `literal_hit_count` column.
This helps separate fast unique searches from broad noisy ones.

9. Add a `nearest_exact_handbook_term` column.
This is crucial for phrases students know from class or prep books that do not literally appear in the handbook.

10. Require four QA passes.
- deduplication
- page-range validation
- FE Civil topic coverage audit
- literal search-hit testing
