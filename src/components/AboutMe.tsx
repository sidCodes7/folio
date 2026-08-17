import './AboutMe.css'

type AboutMeProps = {
  // Placeholder photo slot - pass a real path (e.g. "/images/me.jpg", dropped
  // in public/images/) once a photo exists. Left undefined for now, which
  // renders the empty framed placeholder box from the wireframe.
  photoSrc?: string
  // Placeholder meta row values (design reference had these as literal
  // placeholder text) - pass real values once known.
  location?: string
  education?: string
}

function LocationIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 2C8.14 2 5 5.14 5 9c0 5.25 6.19 12.19 6.46 12.48a.75.75 0 0 0 1.08 0C12.81 21.19 19 14.25 19 9c0-3.86-3.14-7-7-7Zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5Z" />
    </svg>
  )
}

function GraduationCapIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 3 1 8l11 5 9-4.09V17h2V8L12 3Z" />
      <path d="M5 10.18v4.32c0 2 3.13 3.5 7 3.5s7-1.5 7-3.5v-4.32l-7 3.18-7-3.18Z" />
    </svg>
  )
}

export default function AboutMe({
  photoSrc,
  location = 'Location',
  education = 'Education',
}: AboutMeProps) {
  return (
    <section className="about-me">
      <hr className="about-me__divider" />
      <div className="about-me__row">
        <div className="about-me__photo">
          {photoSrc && <img src={photoSrc} alt="Ed Hinrichsen" />}
        </div>
        <div className="about-me__content">
          <h1 id="aboutMe" className="about-me__heading">
            Hi there
          </h1>
          <p>
            My name is Ed Hinrichsen, I'm an award-winning web dev / digital
            designer and full stack software engineer. I have a passion for
            all things technology and design, from software engineering &
            machine learning to UI/UX & 3D graphics.
          </p>
          <p>
            In addition to my love of technology and design, I am also
            interested in education, history, economics and politics.
          </p>
          <p>
            Below are details of some of the projects I have developed over
            my fifteen plus years of coding experience.
          </p>
          <div className="about-me__meta">
            <span className="about-me__meta-item">
              <LocationIcon className="about-me__meta-icon" />
              {location}
            </span>
            <span className="about-me__meta-item">
              <GraduationCapIcon className="about-me__meta-icon" />
              {education}
            </span>
          </div>
        </div>
      </div>
      <hr className="about-me__divider" />
    </section>
  )
}
