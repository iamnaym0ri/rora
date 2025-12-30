import { useState, useEffect } from "react";
import { SearchIcon } from "../../assets/svg";
import "../../index.css";
import axios from "../../axios.jsx";
import { getVersePreviews } from "../../../previews.js";

export default function SearchBar({onSearch, userO, placeholder, searchType, content}) {
  const [query, setQuery] = useState("");

  useEffect(() => {
    setQuery("");
  }, [content]);

  const handleChange = (e) => {
    setQuery(e.target.value);
  };

  const handleSearch = async () => {
    try {
      if(query.length === 0){
        onSearch({error: "blank"});
        return;
      }
      console.log("Search has begun!");

      if(searchType === "personal"){
        const response = await axios.post("/shell/pullUser", { username: query });

        const user = response.data.fUser;

        if (!user) {
          console.log("user not found❌");
          console.log("user is: " , user);
          onSearch({ error: "Sorry, User Not Found😔" });
        } else {
          console.log("user found!");
          console.log(user.username);
          onSearch({ username: user.username, pfp: user.pfp });
        }
      }else if(searchType === "messeges"){
        onSearch({placeHolder : "Friend Messeges Found! or not"})
      }else if(searchType === "verses"){
        const versePreviews = getVersePreviews(userO);
        console.log(`The verse previews from handleSearch are : ${versePreviews}`);
        const foundVerse = versePreviews.find(preview => preview.searchName === query.toLocaleLowerCase())
        onSearch({backgroundGif: foundVerse.backGroundSearch, title: foundVerse.title, id: foundVerse.verseId, name: foundVerse.name});
      }else if(searchType === "overview"){
        onSearch({placeHolder: "Account Found ! or Not"});
      }else{
        const response = await axios.post("/shell/pullUser", { username: query });

        const user = response.data.fUser;

        if (!user) {
          console.log("user not found❌");
          onSearch({ error: "Sorry, User Not Found😔" });
        } else {
          console.log("user found!");
          console.log(user.username);
          onSearch({ username: user.username, pfp: user.pfp });
        }
      }

    } catch (error) {
      if (error.response && error.response.status === 404) {
        console.log("404 ❌ User Not Found");
        onSearch({ error: "Sorry, User Not Found😔" });
      } else {
        console.error("Search failed:", error);
        onSearch({ error: "Search Not Found" });
      }
    }
  };


  return (
    <>
      <div className="search-bar">
        <SearchIcon />
        <input
          type="text"
          placeholder={placeholder}
          value={query}
          onChange={handleChange}
          onKeyDown={(e) => e.key === "Enter" && handleSearch()}
        />
        <button className ="search-btn" onClick={ handleSearch }>Search</button>
      </div>
      
    </>
  );
}
