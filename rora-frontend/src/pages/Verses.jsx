import { Navigate, useNavigate } from "react-router-dom";
import { useState, useEffect } from "react";
import "../index.css"
import Contain from "../MainComponents/Contain";
import Carousel from "./Components/carousel";
import ConfirmModal from "./Components/confirm.jsx";
import axios from "../axios.jsx";
import { useAuth } from "../Auth"; 
import { getVersePreviews } from "../../previews.js";


export default function Verses({open, close, clear, versename, verseid, versetitle}){
    const [isOpen, setIsOpen] = useState(false);
    const [current, setIsCurrent] = useState(0);
    const { user, loading } = useAuth();
    const navigate = useNavigate();

    if (loading) return <div>Loading…</div>;
    if (!user) return <Navigate to="/" />;

    useEffect(() => {
        if (open === true) {
            setIsOpen(true);
            console.log("verse confirm is opened!")
        }
    }, [open]);


    //fetches verse preview data to dispaly on the veses page from previews.js currentlyh in the front end.
    const versePreviews = getVersePreviews(user);
    console.log(versePreviews);

    //verse previews in an array that contains objects, each object is a verse preview.
    //When state current changes it picks a diffrent object!
    const verseId = verseid || versePreviews[current].verseId;
    const verseName = versename || versePreviews[current].name;

    //This function sends verse preview data to backend so verse payload can be fetched.
    //It also sends sub account creation request to the backend and recieves it then navigates to said verse.
    const handleOnConfirm = async () => {
     setIsOpen(false);
        console.log("Confirmed!");
        console.log("Animation triggered!");

        const {data: payload} = await axios.post("/verses/verse", { user, verseId, verseName });

        const versePayload = payload.verse;
        const userSubAccount = payload.subAcc;

        console.log(`Verse Payload is ${versePayload}`);
        console.log(`The new user sub account is ${userSubAccount}`);

        console.log("Animation Stopped");
        console.log("Navigating to verse✨");

        navigate(`/${verseName}`, {
            state: {
                versePayload,
                userSubAccount,
            },
        });
    
    };

    return(   
        <>
            <Contain classN="alignment versesPage" width="100%" height="100%">
                {isOpen && (<ConfirmModal onConfirm={handleOnConfirm} onCancel={() => {setIsOpen(false), close()}} message={`Do you want to enter the ${versetitle || versePreviews[current].title}`} /> )}
                <Contain classN="vContent" width="100%" height="100%" pad="10px">
                    <Carousel slides={versePreviews} clicked={() => {clear(), setIsOpen(true)}} current={current} setCurrent={setIsCurrent}/>
                </Contain>
            </Contain>            
        </>
    );
}