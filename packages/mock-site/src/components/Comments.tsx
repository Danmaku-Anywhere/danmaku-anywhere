import { type FormEvent, useState } from 'react'
import type { EpisodeComment } from '../episodeComments'
import { useSettings } from '../SettingsProvider'
import { Icon } from './Icon'

function avatarColor(name: string) {
  let hash = 0
  for (const char of name) {
    hash = (hash * 31 + char.charCodeAt(0)) % 360
  }
  return `hsl(${hash} 45% 42%)`
}

export function Comments({ initial }: { initial: EpisodeComment[] }) {
  const { t } = useSettings()
  const [draft, setDraft] = useState('')
  const [posted, setPosted] = useState<string[]>([])

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const text = draft.trim()
    if (text) {
      setPosted([text, ...posted])
      setDraft('')
    }
  }

  const mine = posted.map((text) => ({
    name: t.you,
    text,
    time: t.justNow,
    likes: 0,
  }))
  const comments = [...mine, ...initial]

  return (
    <section className="ms-comments">
      <div className="ms-section-head">
        <h2>{t.comments}</h2>
        <span className="ms-muted">{comments.length}</span>
      </div>
      <form className="ms-comment-form" onSubmit={handleSubmit}>
        <input
          className="ms-input"
          value={draft}
          placeholder={t.commentPlaceholder}
          aria-label={t.commentPlaceholder}
          onChange={(event) => setDraft(event.currentTarget.value)}
        />
        <button type="submit" className="ms-button" disabled={!draft.trim()}>
          {t.post}
        </button>
      </form>
      {comments.map((comment, index) => (
        <div key={comments.length - index} className="ms-comment">
          <span
            className="ms-avatar"
            style={{ background: avatarColor(comment.name) }}
            aria-hidden="true"
          >
            {comment.name.slice(0, 1).toUpperCase()}
          </span>
          <div className="ms-comment-body">
            <span className="ms-comment-head">
              <strong>{comment.name}</strong>
              <span className="ms-muted">{comment.time}</span>
            </span>
            <p>{comment.text}</p>
            <span className="ms-comment-likes">
              <Icon name="heart" size={14} />
              {comment.likes}
            </span>
          </div>
        </div>
      ))}
    </section>
  )
}
