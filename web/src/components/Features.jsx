import React, { useState, useEffect, useContext } from 'react';
import FeatureCard from './FeatureCard';
import { getFeatures } from '../services/appService';
import { NavigationContext } from '../contexts/NavigationContext';

const Features = () => {
    const [features, setFeatures] = useState([]);
    const navigate = useContext(NavigationContext);

    useEffect(() => {
        getFeatures().then(setFeatures);
    }, []);

    return (
        <div className="px-6 mt-8 mb-28">
            <h2 className="text-[#363853] font-bold text-[20px] mb-4">Tính năng</h2>
            <div className="grid grid-cols-2 gap-4">
                {features.map((feature, index) => (
                    <div
                        key={feature.id}
                        onClick={() => navigate(feature.path)}
                        className="cursor-pointer transform transition-transform hover:scale-105"
                    >
                        <FeatureCard
                            {...feature}
                        />
                    </div>
                ))}
            </div>
        </div>
    );
};

export default Features;
