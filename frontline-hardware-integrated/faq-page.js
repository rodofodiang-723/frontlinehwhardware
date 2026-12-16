const faqItems = [...document.querySelectorAll('.faq-item')];

faqItems.forEach((item) => {
  const question = item.querySelector('.faq-q');
  const answer = item.querySelector('.faq-a');

  question.addEventListener('click', () => {
    const shouldOpen = !item.classList.contains('open');

    faqItems.forEach((otherItem) => {
      otherItem.classList.remove('open');
      otherItem.querySelector('.faq-q').setAttribute('aria-expanded', 'false');
      otherItem.querySelector('.faq-a').style.maxHeight = '';
    });

    if (shouldOpen) {
      item.classList.add('open');
      question.setAttribute('aria-expanded', 'true');
      answer.style.maxHeight = `${answer.scrollHeight}px`;
    }
  });
});
