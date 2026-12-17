import "../styles/HomePage.css";
import Header from "../components/Header";
import SubjectCard from "../components/SubjectCard";
function HomePage() {
    return (
        <div className="home-page">
            <Header />
            <h1> أهلا بيك في تطبيق الامتحانات</h1>
            <p>يلا نبدأ مذاكرتنا ونشوف هتقدر تحقق ايه انهاردة </p>

            <div className="subjects-grid">
          <SubjectCard
             name="اللغة العربية" 
            description="راجع دروسك وحل امتحاناتك" 
            type="arabic"
            />

            <SubjectCard
             name="اللغة الانجليزية"
             description="طور مستواك وحل امتحاناتك" 
             type="english"
             />

            <SubjectCard
             name="التاريخ الوطني"
             description="راجع الاحداث والشخصيات التاريخية" 
             type="history"
             />

            <SubjectCard
             name="البرمجة"
             description="اتعلم البرمجة واختبر معلوماتك" 
             type="programming"
             />

            <SubjectCard
             name="علم النفس"
             description="افهم التفكير والسلوك واختبر معلوماتك" 
             type="psychology"
             />

            </div>
          
        </div>

    );
}
export default HomePage;