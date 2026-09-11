export default function Contain({children, classN, bgColor, width, height, pad, task, type, m}){
    const style = {
        backgroundColor: bgColor || "black",
        width: width || undefined,
        height: height || undefined,
        padding: pad || undefined,
        margin: m || undefined,
    }

    if(type==="button" && task){
        return(
            <div className={classN} style={style} role="button" onClick={() => task()}>{children}</div>
        );
    }else{
       return (
            <div className={classN} style={style}>{children}</div>
        ); 
    }
}