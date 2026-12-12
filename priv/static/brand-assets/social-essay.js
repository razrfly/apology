const chapters = document.querySelector('#chapters')
const compact = matchMedia('(max-width:900px)')
function resetContents() { chapters.open = !compact.matches }
resetContents()
compact.addEventListener('change', resetContents)
chapters.addEventListener('click', event => {
  if (compact.matches && event.target.closest('a')) chapters.open = false
})
chapters.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    chapters.open = false
    chapters.querySelector('summary').focus()
  }
})
function revealNote() {
  if (location.hash === '#connected') {
    const note = document.querySelector('#connected')
    note.open = true
    note.scrollIntoView()
  }
}
window.addEventListener('hashchange', revealNote)
revealNote()
const links = [...chapters.querySelectorAll('a')]
const sections = links.map(link => document.querySelector(link.hash))
function markChapter() {
  const index = sections.findLastIndex(section => section.getBoundingClientRect().top <= innerHeight * .35)
  links.forEach((link,i) => {
    if (i === index) link.setAttribute('aria-current','location')
    else link.removeAttribute('aria-current')
  })
}
window.addEventListener('scroll', markChapter, {passive:true})
markChapter()

function choices(id, change) {
  const group = document.querySelector(id+' .switch')
  const buttons = [...group.children]
  function choose(index) {
    buttons.forEach((button,i) => button.setAttribute('aria-pressed',String(i===index)))
    change(index)
  }
  buttons.forEach((button,i) => button.addEventListener('click',()=>choose(i)))
  group.hidden = false
  choose(0)
}
choices('#study', index => {
  for (const bar of document.querySelectorAll('#study progress')) {
    bar.previousElementSibling.textContent = index ? bar.value+' / '+bar.max : (bar.value*100/bar.max).toFixed(1)+'%'
  }
})
choices('#loop', index => {
  document.querySelectorAll('#loop ol').forEach((list,i)=>list.hidden=i!==index)
})
const anger = document.querySelector('#anger')
anger.oninput = () => document.querySelector('output').value = anger.value+' / 10'
const dots = document.querySelector('#dots')
const replies = Array.from({length:1000},()=>document.createElement('i'))
dots.append(...replies)
choices('#pile', index => {
  const count = 10 ** index
  replies.forEach((dot,i)=>dot.classList.toggle('on',i<count))
  dots.nextElementSibling.textContent = count.toLocaleString('en-US') + (count===1?' reply':' replies') + ' · Each bright dot is one fictional comment.'
})
const outcomes = document.querySelector('.outcomes')
function decision(title, options) {
  const label = document.createElement('strong')
  label.textContent = title
  const group = document.createElement('div')
  group.className = 'switch'
  for (const option of options) {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = option
    group.append(button)
  }
  outcomes.before(label,group)
  return group
}
const crowd = decision('The crowd',['Approves','Objects'])
const person = decision('You',['Forgive','Withhold forgiveness'])
function decide(group,index) {
  Array.from(group.children).forEach((button,i)=>button.setAttribute('aria-pressed',String(i===index)))
  const result = Number(crowd.lastChild.matches('[aria-pressed=true]')) + 2*Number(person.lastChild.matches('[aria-pressed=true]'))
  Array.from(outcomes.children).forEach((story,i)=>story.hidden=i!==result)
}
outcomes.style.display = 'block'
outcomes.setAttribute('aria-live','polite')
for(const group of [crowd,person]) {
  Array.from(group.children).forEach((button,i)=>button.onclick=()=>decide(group,i))
  decide(group,0)
}
