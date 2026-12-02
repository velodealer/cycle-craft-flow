REVOKE ALL ON public.task_time_entries FROM anon;
REVOKE EXECUTE ON FUNCTION public.book_minutes_for(uuid, text) FROM authenticated;