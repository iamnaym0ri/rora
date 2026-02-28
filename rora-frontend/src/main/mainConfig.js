export function getMainSearchConfig(content, userProfile) {
  if (userProfile) {
    return {
      placeholder: "Search",
      searchType: "profile",
    };
  }

  switch (content) {
    case "Personal":
      return { placeholder: "Search Users", searchType: "personal" };
    case "Messages":
      return { placeholder: "Search Friends", searchType: "messages" };
    case "Verses":
      return { placeholder: "Search Verses", searchType: "verses" };
    case "Overview":
      return { placeholder: "Search Accounts", searchType: "overview" };
    default:
      return { placeholder: "Search Users", searchType: "personal" };
  }
}
