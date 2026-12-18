-- A signed-in user could insert a purchase already marked 'completed' from
-- the browser, getting placeholder PDFs and extra binders without paying.
-- Users may now only insert 'pending' rows; the server (service-role key)
-- is still the only thing that completes them.
drop policy "create own purchases" on masterset_purchases;
create policy "create own purchases" on masterset_purchases
  for insert with check (auth.uid() = user_id and status = 'pending');

drop policy "create own pdf purchases" on masterset_pdf_purchases;
create policy "create own pdf purchases" on masterset_pdf_purchases
  for insert with check (auth.uid() = user_id and status = 'pending');
