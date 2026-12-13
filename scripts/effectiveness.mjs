// PostHog insights for the public portfolio. Leave automated traffic out of reports.
const events = names => names.map((event,order)=>({kind:'EventsNode',event,name:event,order,math:'dau'}));
const properties = [{type:'event',key:'$host',operator:'exact',value:['poornimajagannath.github.io','poornimajagannath.vercel.app']}];
const source = {dateRange:{date_from:'-30d'},properties};
function trend(name,description,names,by) {
  return {name,description,query:{kind:'InsightVizNode',source:{
    ...source,kind:'TrendsQuery',interval:'day',series:events(names),
    ...(by ? {breakdownFilter:{breakdown:by,breakdown_type:'event'}}:{}),
    trendsFilter:{display:'ActionsLineGraph'}
  }}};
}
export const effectiveness={
  dashboard:{name:'Portfolio Effectiveness',description:'Paths to LinkedIn, reading depth and Lab interactions. Clicks indicate interest. Confirm actual conversations separately.'},
  insights:[
    {name:'From homepage to LinkedIn',description:'Ordered journey within seven days. Visitors can take other routes.',
      query:{kind:'InsightVizNode',source:{...source,kind:'FunnelsQuery',
        series:events(['portfolio_home_viewed','work_viewed','case_study_viewed','linkedin_clicked']).map(({math,...step})=>step),
        funnelsFilter:{funnelWindowInterval:7,funnelWindowIntervalUnit:'day',funnelOrderType:'ordered'}}}},
    trend('Discovery by referring domain','Daily unique visitors by initial pageview referrer for each view.',['$pageview'],'$referring_domain'),
    trend('Case study depth','Viewport reached half or 90% of an article. This does not establish reading time.',['case_study_viewed','case_study_halfway','case_study_end_reached']),
    trend('Essay depth','Includes the Kannada build story.',['essay_viewed','essay_halfway','essay_end_reached']),
    trend('Lab exploration','Guide toggles and clicks to source repositories.',['lab_viewed','lab_guide_changed','lab_repository_clicked']),
    trend('LinkedIn clicks by page','Includes direct footer links from articles.',['linkedin_clicked'],'page'),
    trend('Contact intent','Daily unique visitors to Contact and clicks on LinkedIn across the site.',['contact_viewed','linkedin_clicked'])
  ]
};
