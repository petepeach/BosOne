-- The server may no longer call the functions that change a group without saying who asks: they do not check it.
-- 20270101090000_admin_groups.sql left them open for the website from before it. Run this file only once the website that
-- sends the person is live: the one before cannot change a group any more after this, or its people.
-- The functions stay, because the ones that do check run them.
revoke execute on function
  public.add_guest(uuid, uuid, text, uuid[]), public.remove_person(uuid, uuid, boolean), public.add_back(uuid, uuid, uuid),
  public.edit_group(uuid, timestamptz, text, bigint, date, text, numeric, text, jsonb, uuid[]), public.cancel_group(uuid)
from service_role;
