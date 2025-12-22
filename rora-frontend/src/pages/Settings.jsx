import { Back, LogOutIcon } from "../assets/svg"
import CardContain from "../MainComponents/CardContain"
import Button from "./Components/button"
import Contain from "../MainComponents/Contain"

export default function Settings(){
    return (
        <>  
            <div className="subPages settings">
                <div className="back">
                    <CardContain dataType="image" bgColor="black" width="fit-content" height="fit-content" shape="circle" type="button" route="/app">
                        <Back />
                    </CardContain>
                </div>
                <h1 className="settingsTitle">Settings Page</h1>
                <div className="settingsBox">
                   <Contain classN="controls" width="100%" height="83vh" bgColor="transparent">
                        <h2 style={{fontSize: "1.6rem", fontWeight: "600"}}>Controls</h2>
                        <div className="controlHolder">
                            <Button classN="logoutButton" type = "logout" route = "/">
                                Log Out 
                                <Contain width="fit-content" height="fit-content" bgColor="transparent" m="5.5px 0px 0px 0px"><LogOutIcon/></Contain>
                            </Button>
                        </div>
                   </Contain>
                   <Contain classN="controlDisplay" width="100%" height="83vh" bgColor="transparent">

                   </Contain>
                </div>
            </div>
        </>
    )
}