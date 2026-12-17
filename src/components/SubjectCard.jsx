import "../styles/SubjectCard.css";
import { useNavigate } from "react-router-dom";

function SubjectCard({ name, description, type }) {
    const navigate = useNavigate();

    return (
        <div
            className={`subject-card ${type}`}
            onClick={() => navigate(`/subject/${type}`)}
        >
            <h3>{name}</h3>
            <p>{description}</p>
        </div>
    );
}

export default SubjectCard;