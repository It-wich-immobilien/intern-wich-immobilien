// Cookie name for "the list I came from" (written by components/shell/RememberList, read by the ticket page).
// Plain module on purpose: constants from "use client" files can't be read by server code.
export const LAST_LIST_COOKIE = "last_list";
