import Container from "./Components/shell";
import Form from "./Components/form";
import { useState } from "react";
import Alert from "./Components/alert";

export default function Register(){
   const [error, setError] = useState();
   return (
     <>
         {error && (
            <Alert
               message={error}
               type="error"
               dismissible={true}
               onClose={() => {setError(null)}}
            />
         )}
         <Container title="Create New Account!" paragraph="Please Fill out the fields below😊" >
         <Form route="/rora/main/register" mode="register" setError={setError} />
         </Container>
     </>
   );
}