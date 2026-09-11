export default function Container({title, children, paragraph}){
    return (
        <div>
            <h1>{title || undefined}</h1>
            <p>{paragraph || undefined}</p>
            <div>
                {children}
            </div>
        </div>
    );
}